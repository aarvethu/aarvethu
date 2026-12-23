@flow:ADM-PRICING-SAVE @role:admin @ui-verified
Feature: Save pricing settings
  As a Super Admin I want to save the pricing master so that fees and pilot dates are current.

  Background:
    Given I am signed in as a Super Admin and I open the "Pricing" tab of the Admin console

  Scenario: Admin saves pricing
    Then I see "Pricing master" and "Pilot start date"
    When I change the values and choose "Save pricing"
    Then the pricing values are saved

  Scenario: Invalid value is entered
    When I enter an invalid amount or date
    Then the save is refused
    And I see what is wrong

  Scenario: Saving fails
    Given the pricing cannot be saved
    Then I see the reason in a message
    And the old values stay
