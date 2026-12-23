@flow:ADM-CONTRACT-EDIT @role:admin @ui-verified
Feature: Edit a partner contract
  As a Super Admin I want to record a partner contract so that agreed benefits are kept.

  Background:
    Given I am signed in as a Super Admin and I open the "Contracts" tab of the Admin console

  Scenario: Admin saves contract terms
    Then I see "College partner" and "Internal — what was agreed and when"
    When I choose a college, enter the "Contract reference", "Effective from" and "Effective to" dates
    And I choose "Save contract"
    Then the contract terms are saved
    And I see "Existing Founding 100 partners retain their agreed contractual benefits"

  Scenario: Required terms are missing
    When I save without a college or reference
    Then the save is refused
    And I see what is missing

  Scenario: Saving fails
    Given the contract cannot be saved
    Then I see the reason in a message
    And the old terms stay
