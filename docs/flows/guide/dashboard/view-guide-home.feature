@flow:GUIDE-DASH-VIEW @role:guide @ui-verified
Feature: View the guide dashboard
  As a guide I want to see my activity and active students so that I know where to focus next.

  Background:
    Given I am signed in as a guide and I open the "Overview" tab of the guide console

  Scenario: Guide sees the dashboard
    Then I see "Guide Dashboard"
    And I see "Credits", "Leads acquired" and "Active students"
    And I see "Open guidance leads" with the latest guidance requests
    And I see new guidance requests appear in real time

  Scenario: External admission pricing
    Then I see that each external admission activation costs 500 credits
    And I do not see a free leads allowance

  Scenario: Guide opens a guidance lead
    When I choose one of the guidance requests
    Then its details open

  Scenario: Guide has no active students or leads
    Then the lists are empty with a short message
    And no error is shown

  Scenario: Visitor who is not an approved guide
    Given I am signed out
    When I open the guide console
    Then I am asked to sign in as a guide
