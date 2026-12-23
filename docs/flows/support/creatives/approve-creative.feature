@flow:SUP-CREATIVE-APPROVE @role:support @ui-verified
Feature: Approve a sponsor creative
  As a support user I want to approve a college or guide advert so that it can be shown to students.

  Background:
    Given I am signed in as a support user and I open the "Creatives" tab of the support console

  Scenario: Support user approves a creative
    Then I see "Creative moderation" with "College and guide artwork waiting for approval appears here." when there are items
    When I choose "Approve" on a creative
    Then it can be shown in the sponsor placement

  Scenario: Nothing to review
    Then I see "Nothing to review"

  Scenario: Approving fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the creative stays pending
