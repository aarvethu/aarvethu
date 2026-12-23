@flow:ADM-CONTRACT-CLEAR @role:admin @ui-verified
Feature: Clear a partner contract
  As a Super Admin I want to clear a contract so that an ended agreement stops applying.

  Background:
    Given I am signed in as a Super Admin and I open the "Contracts" tab of the Admin console

  Scenario: Admin clears a contract
    When I choose "Clear contract terms" on a college
    Then I see "Clear contract terms?"
    When I confirm, the contract terms are removed for that college

  Scenario: Admin keeps the contract
    When I choose "Keep contract"
    Then the dialog closes
    And the contract stays

  Scenario: Clearing fails
    Given the contract cannot be cleared
    Then I see the reason in a message
    And the contract stays
